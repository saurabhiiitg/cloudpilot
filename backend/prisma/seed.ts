import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const email = 'admin@cloudpilot.dev';
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    const passwordHash = await bcrypt.hash('CloudPilot123!', 12);
    await prisma.user.create({
      data: {
        email,
        name: 'CloudPilot Admin',
        passwordHash,
        themePreference: 'dark',
        defaultProvider: 'LOCAL_DOCKER',
      },
    });
    console.log('Seeded default user: admin@cloudpilot.dev / CloudPilot123!');
  } else {
    console.log('Seed user already exists.');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
