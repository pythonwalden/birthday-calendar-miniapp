import { View, Text } from '@tarojs/components'

interface AppTopbarProps {
  title: string
  hint?: string
}

export default function AppTopbar({ title, hint }: AppTopbarProps) {
  return (
    <View className='app-topbar'>
      <Text className='app-topbar__title'>{title}</Text>
      {hint ? <Text className='app-topbar__hint'>{hint}</Text> : <View />}
    </View>
  )
}
