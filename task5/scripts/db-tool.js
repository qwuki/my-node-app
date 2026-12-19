// Служебные команды для демонстраций: node task5/scripts/db-tool.js <command>
//   drop-users | promote-admin <email> | show-hash <email> | count
const { connect, close } = require('../src/db');

(async () => {
  const cmd = process.argv[2];
  const email = process.argv[3] || 'ivan@example.com';
  const db = await connect();
  const users = db.collection('users');
  switch (cmd) {
    case 'drop-users': {
      await users.drop().catch(() => {});
      console.log('✔ коллекция users удалена');
      break;
    }
    case 'promote-admin': {
      const r = await users.updateOne({ email }, { $set: { role: 'admin' } });
      console.log(`✔ role=admin для ${email}: matched=${r.matchedCount}`);
      break;
    }
    case 'show-hash': {
      const u = await users.findOne({ email }, { projection: { email: 1, password: 1 } });
      console.log(u ? `{ email: "${u.email}", password: "${u.password}" }` : 'пользователь не найден');
      break;
    }
    case 'count': {
      console.log('users:', await users.countDocuments());
      break;
    }
    default:
      console.log('команды: drop-users | promote-admin <email> | show-hash <email> | count');
  }
  await close();
})().catch((e) => { console.error('✖', e.message); process.exit(1); });
