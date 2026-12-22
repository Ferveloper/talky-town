import { BadRequestException, INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { apiDocsEnabled } from "./config/api-config";
import { ApiExceptionFilter } from "./common/api-exception.filter";
import { attachResponseContracts } from "./common/swagger-contracts";
/**
 * Only proxies on the private network (the BFF, a local reverse proxy) may tell the API who the
 * real client is through X-Forwarded-For. Public addresses in the chain are never trusted.
 */
export const TRUSTED_PROXIES = "loopback, uniquelocal";

export function configureApp(app: INestApplication) {
  app.getHttpAdapter().getInstance().set("trust proxy", TRUSTED_PROXIES);
  app.enableCors({
    origin: process.env.API_CORS_ORIGIN ?? "http://localhost:3000",
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      validationError: { target: false, value: false },
      exceptionFactory: (errors) => {
        // Never retain rejected input in validation responses.
        return new BadRequestException({
          code: "VALIDATION_ERROR",
          fields: errors.map((error) => ({
            field: error.constraints?.whitelistValidation ? "unknown" : error.property,
            rules: Object.keys(error.constraints ?? {}),
          })),
        });
      },
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  const config = new DocumentBuilder()
    .setTitle("TalkyTown API")
    .setDescription(
      "Phase 7 backend with gamification, child safety and Mock/cloud/local runtimes.",
    )
    .setVersion("0.7.0")
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  attachResponseContracts(document);
  const settings = app.get(ConfigService);
  if (apiDocsEnabled(settings.get("API_DOCS_ENABLED"), settings.get("NODE_ENV")))
    SwaggerModule.setup("docs", app, document);
  return document;
}
