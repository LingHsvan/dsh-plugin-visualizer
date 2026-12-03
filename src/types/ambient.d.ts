declare module '*.css' {
  const content: string
  export default content
}

declare module 'virtual:morphdom' {
  const morphdomInlineCode: string
  export default morphdomInlineCode
}

declare module '@deepseek-ai/dsh-client-ui-primitives' {
  export interface IconProps {
    size?: number
    className?: string
  }

  export function IconLayersOutlineRegular(props: IconProps): import('react').JSX.Element
  export function IconEyeOutlineRegular(props: IconProps): import('react').JSX.Element

  export interface DisclosureRowProps {
    icon: import('react').ReactNode
    title: string
    open: boolean
    expandable: boolean
    onToggle: () => void
    running?: boolean | undefined
    expandOnRowClick?: boolean | undefined
    previewChevron?: boolean | undefined
    keepContentWhenOpen?: boolean | undefined
    collapsedContent?: import('react').ReactNode
    headerAccessory?: import('react').ReactNode
    children?: import('react').ReactNode
    className?: string | undefined
    rowClassName?: string | undefined
    contentClassName?: string | undefined
    contentLayoutClassName?: string | undefined
    leadingClassName?: string | undefined
    chevronClassName?: string | undefined
    titleClassName?: string | undefined
  }

  export function DisclosureRow(props: DisclosureRowProps): import('react').JSX.Element
}
