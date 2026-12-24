import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { prismaClientOptions } from "./prisma-client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super(prismaClientOptions());
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
