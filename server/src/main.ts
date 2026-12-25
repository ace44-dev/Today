import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module.js";
import { assertSecureConfig } from "./common/security.js";
import { UPLOAD_DIR } from "./uploads/uploads.service.js";

async function bootstrap() {
  // Zaif yoki ochiq maxfiy kalit bilan ishga tushishdan oldin to'xtatamiz.
  assertSecureConfig();

  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Reverse proxy (Nginx, Vercel va h.k.) orqasida bo'lsa TRUST_PROXY=1 qo'ying,
  // aks holda rate limit barcha foydalanuvchilarni bitta IP deb hisoblaydi.
  if (process.env.TRUST_PROXY) {
    app.set("trust proxy", Number(process.env.TRUST_PROXY));
  }

  // Nashriyot portalidagi kitob muqovalari (data URL) uchun JSON hajmi kattaroq.
  app.useBodyParser('json', { limit: '3mb' });

  app.disable("x-powered-by");
  app.use(
    (
      _req: unknown,
      res: { setHeader: (k: string, v: string) => void },
      next: () => void,
    ) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Referrer-Policy", "no-referrer");
      if (process.env.NODE_ENV === "production") {
        res.setHeader(
          "Strict-Transport-Security",
          "max-age=31536000; includeSubDomains",
        );
      }
      next();
    },
  );
  app.enableShutdownHooks();

  app.setGlobalPrefix(process.env.API_PREFIX ?? "api");

  // Yuklangan rasm va fayllar: /<API_PREFIX>/uploads/<nom>. Nomlar tasodifiy; papka ro'yxati ko'rsatilmaydi.
  app.useStaticAssets(UPLOAD_DIR, {
    prefix: `/${process.env.API_PREFIX ?? "api"}/uploads/`,
    index: false,
    maxAge: "7d",
    setHeaders: (res) => {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
    },
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(",").map((origin) =>
      origin.trim(),
    ) ?? ["http://localhost:5173"],
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Filial", "X-Owner-Scope"],
  });

  const swaggerEnabled =
    process.env.NODE_ENV !== "production" ||
    process.env.SWAGGER_ENABLED === "true";

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("Today Ta'lim Markazi API")
      .setDescription("Öquv markaziga ariza yuboriş API")
      .setVersion("1.0")
      .addBearerAuth(
        {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Admin JWT tokenini kiriting",
        },
        "access-token",
      )
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("docs", app, document, {
      useGlobalPrefix: true,
    });
  }

  await app.listen(Number(process.env.PORT ?? 4000));
}

bootstrap();
