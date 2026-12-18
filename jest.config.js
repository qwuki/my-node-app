module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/task5/tests/**/*.test.js'],
  collectCoverageFrom: [
    'task5/src/services/userService.js',
    'task5/src/schemas/**/*.js',
  ],
  coverageDirectory: 'coverage',
  coverageThreshold: {
    global: { statements: 80, branches: 70, functions: 80, lines: 80 },
  },
  testTimeout: 60000,
};
