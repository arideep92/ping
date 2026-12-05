import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PostsModule } from '../posts/posts.module';
import {
  BookmarksController,
  PostsInteractionsController,
  RepliesController,
} from './interactions.controller';
import { InteractionsService } from './interactions.service';
import { RepliesService } from './replies.service';

@Module({
  imports: [AuthModule, PostsModule],
  controllers: [PostsInteractionsController, RepliesController, BookmarksController],
  providers: [InteractionsService, RepliesService],
  exports: [InteractionsService, RepliesService],
})
export class InteractionsModule {}
