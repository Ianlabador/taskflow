"use client"

import React, { useCallback, useState } from "react";
import { useDropzone } from "react-dropzone";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { FileAttachment } from "@prisma/client";
import {
  Upload,
  X,
  File,
  Image as ImageIcon,
  FileText,
  Music,
  Video,
  Archive,
  AlertCircle,
  Download,
  Trash2,
} from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";
import { toast } from "sonner";

interface FileUploadProps {
  taskId: string;
  attachments: (FileAttachment & {
    uploader: {
      id: string;
      name: string | null;
      image: string | null;
    };
  })[];
  storageUsed: bigint;
  maxStorage: bigint;
  onUpload: (files: File[]) => Promise<void>;
  onDelete: (attachmentId: string) => Promise<void>;
  canDelete: (attachment: FileAttachment) => boolean;
}

export function FileUpload({
  taskId,
  attachments,
  storageUsed,
  maxStorage,
  onUpload,
  onDelete,
  canDelete,
}: FileUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [dragOver, setDragOver] = useState(false);

  const storagePercentage = Number((storageUsed * BigInt(100)) / maxStorage);
  const remainingStorage = maxStorage - storageUsed;

  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      // Check if files would exceed storage limit
      const totalSize = acceptedFiles.reduce((acc, file) => acc + file.size, 0);
      if (BigInt(totalSize) > remainingStorage) {
        toast.error("Not enough storage space", {
          description: `You need ${formatBytes(totalSize)} but only have ${formatBytes(remainingStorage)} remaining.`,
        });
        return;
      }

      setUploading(true);
      const progress: Record<string, number> = {};
      acceptedFiles.forEach((file) => {
        progress[file.name] = 0;
      });
      setUploadProgress(progress);

      try {
        await onUpload(acceptedFiles);
        toast.success(`${acceptedFiles.length} file(s) uploaded successfully`);
      } catch (error) {
        toast.error("Failed to upload files");
      } finally {
        setUploading(false);
        setUploadProgress({});
      }
    },
    [onUpload, remainingStorage]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    maxSize: 50 * 1024 * 1024, // 50MB per file
    onDragEnter: () => setDragOver(true),
    onDragLeave: () => setDragOver(false),
  });

  const handleDelete = async (attachmentId: string) => {
    try {
      await onDelete(attachmentId);
      toast.success("File deleted successfully");
    } catch (error) {
      toast.error("Failed to delete file");
    }
  };

  return (
    <div className="space-y-4">
      {/* Storage Indicator */}
      <div className="bg-muted/50 p-4 rounded-lg">
        <div className="flex justify-between text-sm mb-2">
          <span className="text-muted-foreground">Storage Used</span>
          <span className="font-medium">
            {formatBytes(storageUsed)} / {formatBytes(maxStorage)}
          </span>
        </div>
        <div className="h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
          <div
            className={cn(
              "h-full transition-all duration-300",
              storagePercentage >= 90
                ? "bg-red-500"
                : storagePercentage >= 70
                ? "bg-yellow-500"
                : "bg-green-500"
            )}
            style={{ width: `${Math.min(100, storagePercentage)}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          {formatBytes(remainingStorage)} remaining
        </p>
      </div>

      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={cn(
          "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-all",
          dragOver || isDragActive
            ? "border-primary bg-primary/5"
            : "border-gray-300 dark:border-gray-700 hover:border-gray-400 dark:hover:border-gray-600",
          uploading && "opacity-50 cursor-not-allowed"
        )}
      >
        <input {...getInputProps()} disabled={uploading} />
        <Upload className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
        <p className="text-sm font-medium">
          {isDragActive ? "Drop files here" : "Drag & drop files here"}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          or click to select files (max 50MB per file)
        </p>
      </div>

      {/* Upload Progress */}
      {uploading && Object.keys(uploadProgress).length > 0 && (
        <div className="space-y-2">
          {Object.entries(uploadProgress).map(([fileName, progress]) => (
            <div key={fileName} className="bg-muted p-3 rounded-lg">
              <div className="flex justify-between text-sm mb-1">
                <span className="truncate max-w-[200px]">{fileName}</span>
                <span className="text-muted-foreground">{progress}%</span>
              </div>
              <Progress value={progress} className="h-2" />
            </div>
          ))}
        </div>
      )}

      {/* File List */}
      {attachments.length > 0 && (
        <ScrollArea className="max-h-[300px]">
          <div className="space-y-2">
            {attachments.map((attachment) => (
              <FileItem
                key={attachment.id}
                attachment={attachment}
                onDelete={() => handleDelete(attachment.id)}
                canDelete={canDelete(attachment)}
              />
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}

interface FileItemProps {
  attachment: FileAttachment & {
    uploader: {
      id: string;
      name: string | null;
      image: string | null;
    };
  };
  onDelete: () => void;
  canDelete: boolean;
}

function FileItem({ attachment, onDelete, canDelete }: FileItemProps) {
  const getFileIcon = () => {
    const mimeType = attachment.mimeType;
    if (mimeType.startsWith("image/")) return <ImageIcon className="h-5 w-5" />;
    if (mimeType.startsWith("video/")) return <Video className="h-5 w-5" />;
    if (mimeType.startsWith("audio/")) return <Music className="h-5 w-5" />;
    if (mimeType.includes("pdf")) return <FileText className="h-5 w-5" />;
    if (mimeType.includes("zip") || mimeType.includes("rar"))
      return <Archive className="h-5 w-5" />;
    return <File className="h-5 w-5" />;
  };

  const getFileColor = () => {
    const mimeType = attachment.mimeType;
    if (mimeType.startsWith("image/"))
      return "bg-purple-100 text-purple-600 dark:bg-purple-900 dark:text-purple-300";
    if (mimeType.startsWith("video/"))
      return "bg-red-100 text-red-600 dark:bg-red-900 dark:text-red-300";
    if (mimeType.startsWith("audio/"))
      return "bg-yellow-100 text-yellow-600 dark:bg-yellow-900 dark:text-yellow-300";
    if (mimeType.includes("pdf"))
      return "bg-red-100 text-red-600 dark:bg-red-900 dark:text-red-300";
    return "bg-blue-100 text-blue-600 dark:bg-blue-900 dark:text-blue-300";
  };

  return (
    <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg group hover:bg-muted transition-colors">
      <div className={cn("p-2 rounded-lg", getFileColor())}>{getFileIcon()}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{attachment.originalName}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{formatBytes(attachment.size)}</span>
          <span>•</span>
          <span>by {attachment.uploader.name}</span>
          <span>•</span>
          <span>{new Date(attachment.createdAt).toLocaleDateString()}</span>
        </div>
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          asChild
        >
          <a href={attachment.url} download target="_blank" rel="noopener noreferrer">
            <Download className="h-4 w-4" />
          </a>
        </Button>
        {canDelete && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive hover:text-destructive"
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

// Storage Warning Component
interface StorageWarningProps {
  storageUsed: bigint;
  maxStorage: bigint;
}

export function StorageWarning({ storageUsed, maxStorage }: StorageWarningProps) {
  const percentage = Number((storageUsed * BigInt(100)) / maxStorage);

  if (percentage < 80) return null;

  return (
    <div
      className={cn(
        "flex items-center gap-2 p-3 rounded-lg text-sm",
        percentage >= 95
          ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
          : "bg-yellow-100 text-yellow-700 dark:bg-yellow-950 dark:text-yellow-300"
      )}
    >
      <AlertCircle className="h-4 w-4 flex-shrink-0" />
      <span>
        {percentage >= 95
          ? "Storage almost full! Delete some files or upgrade your plan."
          : "Storage is getting full. Consider upgrading your plan."}
      </span>
    </div>
  );
}
