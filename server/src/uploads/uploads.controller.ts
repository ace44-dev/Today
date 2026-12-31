import { Controller, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/roles.js';
import { AUDIO_MAX_BYTES, DOCUMENT_MAX_BYTES, IMAGE_MAX_BYTES, UploadsService, VIDEO_MAX_BYTES } from './uploads.service.js';

@ApiTags('Uploads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  /** Yo'riqnoma videosi (HR) va vazifa bosqichiga biriktiriladigan video (vazifa beruvchilar). */
  @Post('video')
  @Roles('superadmin', 'hr', 'manager', 'head_manager', 'head_teacher', 'chief_accountant')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: VIDEO_MAX_BYTES, files: 1 } }))
  video(@UploadedFile() file?: Express.Multer.File) {
    return this.uploads.save(file, 'video');
  }

  @Post('image')
  @Roles('superadmin', 'manager', 'head_manager', 'publisher', 'author', 'warehouse', 'teacher', 'student', 'examiner', 'yurist', 'branch', 'accountant', 'chief_accountant', 'support_teacher', 'hr', 'head_teacher')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: IMAGE_MAX_BYTES, files: 1 } }))
  image(@UploadedFile() file?: Express.Multer.File) {
    return this.uploads.save(file, 'image');
  }

  @Post('document')
  @Roles('superadmin', 'manager', 'head_manager', 'publisher', 'author', 'warehouse', 'teacher', 'student', 'examiner', 'yurist', 'branch', 'accountant', 'chief_accountant', 'support_teacher', 'hr', 'head_teacher')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: DOCUMENT_MAX_BYTES, files: 1 } }))
  document(@UploadedFile() file?: Express.Multer.File) {
    return this.uploads.save(file, 'document');
  }

  /** Yo'riqnoma darslari va vazifa bosqichlari uchun Word, Excel va PowerPoint fayllar. */
  @Post('office')
  @Roles('superadmin', 'hr', 'manager', 'head_manager', 'head_teacher', 'chief_accountant')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: DOCUMENT_MAX_BYTES, files: 1 } }))
  office(@UploadedFile() file?: Express.Multer.File) {
    return this.uploads.save(file, 'office');
  }

  @Post('audio')
  @Roles('superadmin', 'author', 'examiner', 'hr')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: AUDIO_MAX_BYTES, files: 1 } }))
  audio(@UploadedFile() file?: Express.Multer.File) {
    return this.uploads.save(file, 'audio');
  }
}
