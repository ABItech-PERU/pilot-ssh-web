import type { AntiBotElement } from '@abitechdev/antibot'
import type { DetailedHTMLProps, HTMLAttributes } from 'react'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'abitech-antibot': DetailedHTMLProps<HTMLAttributes<AntiBotElement>, AntiBotElement> & {
        sitekey: string
        action?: string
        theme?: 'auto' | 'light' | 'dark'
        size?: 'normal' | 'compact' | 'flexible'
        language?: string
      }
    }
  }
}
