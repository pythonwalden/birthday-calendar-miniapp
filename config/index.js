// Taro CLI 要求的构建配置（计划 Task 1 遗漏，Ruling 已记入 SDD 账本）
module.exports = {
  projectName: 'birthday-miniapp',
  designWidth: 750,
  deviceRatio: { 640: 2.34 / 2, 750: 1, 828: 1.81 / 2, 375: 2 },
  sourceRoot: 'src',
  outputRoot: 'dist',
  framework: 'react',
  compiler: 'webpack5',
  plugins: []
}
