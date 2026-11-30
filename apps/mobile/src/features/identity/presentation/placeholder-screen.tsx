import type { JSX } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export function PlaceholderScreen(): JSX.Element {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header">هيكل تطبيق Barrio Ball جاهز</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
});
