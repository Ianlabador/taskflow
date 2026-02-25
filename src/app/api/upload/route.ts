import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { prisma } from "@/lib/prisma";
import { checkStorageLimit } from "@/middleware/plan-guard";
import { writeFile } from "fs/promises";
import { mkdir } from "fs/promises";
import path from "path";
import { existsSync } from "fs";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "./uploads";
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB max per file

// POST /api/upload - Upload a file
export async function POST(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File;
    const taskId = formData.get("taskId") as string;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!taskId) {
      return NextResponse.json({ error: "Task ID is required" }, { status: 400 });
    }

    // Check file size
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds maximum of ${MAX_FILE_SIZE / 1024 / 1024}MB` },
        { status: 400 }
      );
    }

    // Check storage limit
    const storageCheck = await checkStorageLimit(token.organizationId, BigInt(file.size));
    if (!storageCheck.allowed) {
      return NextResponse.json(
        {
          error: "Storage limit exceeded",
          message: storageCheck.reason,
          currentUsage: storageCheck.currentUsage,
          limit: storageCheck.limit,
          upgradeTo: storageCheck.upgradeTo,
        },
        { status: 403 }
      );
    }

    // Verify task belongs to organization
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        project: {
          organizationId: token.organizationId,
        },
      },
    });

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // Generate unique filename
    const timestamp = Date.now();
    const originalName = file.name;
    const extension = path.extname(originalName);
    const filename = `${timestamp}-${Math.random().toString(36).substring(2, 15)}${extension}`;

    // Ensure upload directory exists
    const orgUploadDir = path.join(UPLOAD_DIR, token.organizationId);
    if (!existsSync(orgUploadDir)) {
      await mkdir(orgUploadDir, { recursive: true });
    }

    // Save file
    const filePath = path.join(orgUploadDir, filename);
    const bytes = await file.arrayBuffer();
    await writeFile(filePath, Buffer.from(bytes));

    // Create file attachment record
    const attachment = await prisma.fileAttachment.create({
      data: {
        taskId,
        filename,
        originalName,
        mimeType: file.type,
        size: BigInt(file.size),
        url: `/uploads/${token.organizationId}/${filename}`,
        uploadedBy: token.id as string,
        scanStatus: "PENDING", // Will be scanned by background job
      },
      include: {
        uploader: {
          select: { id: true, name: true, image: true },
        },
      },
    });

    // Update organization storage used
    await prisma.organization.update({
      where: { id: token.organizationId },
      data: {
        storageUsed: {
          increment: BigInt(file.size),
        },
      },
    });

    // Create activity log
    await prisma.activityLog.create({
      data: {
        taskId,
        userId: token.id as string,
        action: "file_attached",
        newValue: originalName,
      },
    });

    return NextResponse.json(
      {
        attachment,
        message: "File uploaded successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error uploading file:", error);
    return NextResponse.json(
      { error: "Failed to upload file" },
      { status: 500 }
    );
  }
}

// DELETE /api/upload - Delete a file
export async function DELETE(req: NextRequest) {
  try {
    const token = await getToken({ req });
    if (!token?.organizationId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const attachmentId = searchParams.get("id");

    if (!attachmentId) {
      return NextResponse.json({ error: "Attachment ID is required" }, { status: 400 });
    }

    // Get attachment
    const attachment = await prisma.fileAttachment.findFirst({
      where: {
        id: attachmentId,
        task: {
          project: {
            organizationId: token.organizationId,
          },
        },
      },
    });

    if (!attachment) {
      return NextResponse.json({ error: "Attachment not found" }, { status: 404 });
    }

    // Check permissions (admin or uploader)
    const canDelete =
      token.role === "ADMIN" || attachment.uploadedBy === token.id;

    if (!canDelete) {
      return NextResponse.json(
        { error: "You don't have permission to delete this file" },
        { status: 403 }
      );
    }

    // Delete file from disk
    try {
      const filePath = path.join(UPLOAD_DIR, token.organizationId, attachment.filename);
      if (existsSync(filePath)) {
        const { unlink } = await import("fs/promises");
        await unlink(filePath);
      }
    } catch (error) {
      console.error("Error deleting file from disk:", error);
      // Continue to delete database record even if file deletion fails
    }

    // Delete attachment record
    await prisma.fileAttachment.delete({
      where: { id: attachmentId },
    });

    // Update organization storage used
    await prisma.organization.update({
      where: { id: token.organizationId },
      data: {
        storageUsed: {
          decrement: attachment.size,
        },
      },
    });

    // Create activity log
    await prisma.activityLog.create({
      data: {
        taskId: attachment.taskId,
        userId: token.id as string,
        action: "file_deleted",
        oldValue: attachment.originalName,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting file:", error);
    return NextResponse.json(
      { error: "Failed to delete file" },
      { status: 500 }
    );
  }
}
