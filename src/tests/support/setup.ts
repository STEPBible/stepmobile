jest.mock('expo-sqlite', () => require('./expoSqlite'))
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
)
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)
