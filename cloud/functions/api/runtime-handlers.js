function loadHandler(name) {
  try {
    return require(`./${name}`)
  } catch (error) {
    if (error && error.code !== 'MODULE_NOT_FOUND') throw error
    return require(`./handlers/${name}`)
  }
}

module.exports = {
  init: loadHandler('init'),
  submitBirthday: loadHandler('submitBirthday'),
  getMyBirthday: loadHandler('getMyBirthday'),
  deleteBirthday: loadHandler('deleteBirthday'),
  getCalendar: loadHandler('getCalendar'),
  getQrcode: loadHandler('getQrcode'),
  addFriend: loadHandler('addFriend'),
  createFriendRequest: loadHandler('createFriendRequest'),
  respondFriendRequest: loadHandler('respondFriendRequest'),
  getFriendInviteProfile: loadHandler('getFriendInviteProfile'),
  getFriendRequests: loadHandler('getFriendRequests'),
  deleteFriend: loadHandler('deleteFriend'),
  getFriends: loadHandler('getFriends'),
  updateFriendRemark: loadHandler('updateFriendRemark')
}
