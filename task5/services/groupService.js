const model = require('../models/groupModel');
const { validateGroup, parseId, notFound } = require('./validation');

module.exports = {
  list: (db) => model.list(db),
  async create(db, body) {
    validateGroup(body);
    const id = await model.insert(db, body.name);
    return model.findById(db, id);
  },
  async students(db, rawId) {
    const group = await model.findById(db, parseId(rawId));
    if (!group) throw notFound('Группа');
    return { group, students: await model.students(db, group.name) };
  },
};
