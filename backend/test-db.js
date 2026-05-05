const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testDB() {
  try {
    console.log('Testing database...');
    const count = await prisma.workItem.count();
    console.log('Work items in DB:', count);
    const items = await prisma.workItem.findMany();
    console.log('Items found:', items.length);
    if (items.length > 0) {
      console.log(JSON.stringify(items[0], null, 2));
    }
    await prisma.$disconnect();
    process.exit(0);
  } catch (e) {
    console.error('Error:', e.message);
    await prisma.$disconnect();
    process.exit(1);
  }
}

testDB();
