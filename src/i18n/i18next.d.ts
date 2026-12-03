import 'i18next'
import type { sc } from './resources'

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation'
    resources: {
      translation: typeof sc
    }
  }
}
