import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { FeedController, PostsController, UserPostsController } from './posts.controller';
import { PostsService } from './posts.service';

@Module({
  imports: [AuthModule],
  controllers: [PostsController, UserPostsController, FeedController],
  providers: [PostsService],
  exports: [PostsService],
})
export class PostsModule {}
