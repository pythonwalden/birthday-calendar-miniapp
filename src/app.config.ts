export default defineAppConfig({
  pages: [
    'pages/calendar/index',
    'pages/birthday-form/index',
    // 保留旧路径，确保已生成的好友码仍能进入可用页面。
    'pages/index/index',
    'pages/qrcode/index',
    'pages/mine/index',
    'pages/friends/index'
  ],
  window: {
    navigationStyle: 'custom',
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#ffffff',
    navigationBarTitleText: '生日日历',
    navigationBarTextStyle: 'black'
  },
  permission: {
    'scope.writePhotosAlbum': {
      desc: '保存好友二维码到相册，方便分享给朋友',
    },
  },
})
