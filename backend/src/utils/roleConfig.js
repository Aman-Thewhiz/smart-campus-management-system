const ROLE_TO_TABLE_MAP = {
  student: {
    tableName: 'students',
    idColumn: 'student_id',
    departmentColumn: 'department_id',
  },
  faculty: {
    tableName: 'faculty',
    idColumn: 'faculty_id',
    departmentColumn: 'department_id',
  },
  admin: {
    tableName: 'admins',
    idColumn: 'admin_id',
    departmentColumn: null,
  },
};

function getRoleConfig(role) {
  return ROLE_TO_TABLE_MAP[role] || null;
}

function isValidRole(role) {
  return Object.prototype.hasOwnProperty.call(ROLE_TO_TABLE_MAP, role);
}

module.exports = {
  ROLE_TO_TABLE_MAP,
  getRoleConfig,
  isValidRole,
};
