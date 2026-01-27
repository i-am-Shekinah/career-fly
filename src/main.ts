import { ValidationPipe } from '@nestjs/common';
import {
  HttpAdapterHost,
  NestFactory,
} from '@nestjs/core';
import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';

import { AppModule } from './app.module';
import {
  PrismaClientExceptionFilter,
} from './common/filters/prisma-client-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const { httpAdapter } = app.get(HttpAdapterHost);
  app.useGlobalFilters(new PrismaClientExceptionFilter(httpAdapter));

  // Swagger configuration
  const config = new DocumentBuilder()
    .setTitle('Career Fly API')
    .setDescription('API documentation for Career Fly')
    .setVersion('1.0.0')
    .addBearerAuth()
    .setContact('Michael Olatunji', '', 'michaelolatunji.dev@gmail.com')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
