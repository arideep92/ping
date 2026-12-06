import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaModule } from '../media/media.module';
import { LinkPreviewService } from './link-preview.service';
import { PostMediaService } from './post-media.service';
import { FeedController, PostsController, UserPostsController } from './posts.controller';
import { PostsService } from './posts.service';

@Module({
  imports: [AuthModule, MediaModule],
  controllers: [PostsController, UserPostsController, FeedController],
  providers: [PostsService, PostMediaService, LinkPreviewService],
  exports: [PostsService, PostMediaService, LinkPreviewService],
})
export class PostsModule {}
