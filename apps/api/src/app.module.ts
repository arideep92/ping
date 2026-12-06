import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AuthModule } from './auth/auth.module';
import { RateLimitModule } from './common/rate-limit/rate-limit.module';
import { FollowModule } from './follow/follow.module';
import { InteractionsModule } from './interactions/interactions.module';
import { MediaModule } from './media/media.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PostsModule } from './posts/posts.module';
import { PrismaModule } from './prisma/prisma.module';
import { SearchModule } from './search/search.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
    }),
    PrismaModule,
    MediaModule,
    RateLimitModule,
    NotificationsModule,
    AuthModule,
    FollowModule,
    PostsModule,
    InteractionsModule,
    UsersModule,
    SearchModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
