/** Shared Tailwind class recipes for the editor chrome. */
export const panelChrome =
  'rounded-[14px] border border-line bg-[linear-gradient(180deg,rgba(41,33,25,0.95),rgba(23,18,14,0.96))] shadow-[0_18px_46px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,238,196,0.07)] backdrop-blur-[10px]'

export const toolbarButton =
  'inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-[9px] border border-transparent bg-[rgba(255,240,200,0.045)] px-[9px] py-1.5 text-[12.5px] text-text-warm transition-[background,border-color,color,transform] duration-150 hover:bg-[rgba(255,240,200,0.11)] active:translate-y-px disabled:cursor-default disabled:opacity-30'

export const activeToolbarButton = 'border-gold/60 bg-gold/20 text-gold-bright'

export const subtleToolbarButton = 'px-[9px] py-1.5 text-xs text-muted'

export const activeSubtleButton = 'text-gold-bright'

export const panelButton =
  'inline-flex cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-[9px] border border-transparent bg-[rgba(255,240,200,0.045)] px-[9px] py-1.5 text-[12.5px] text-text-warm transition-colors duration-150 hover:bg-[rgba(255,240,200,0.11)] active:translate-y-px disabled:cursor-default disabled:opacity-30'

export const dangerButton =
  'mt-1 inline-flex cursor-pointer items-center justify-center rounded-[9px] border border-danger/35 bg-danger/[0.06] px-[9px] py-1.5 text-[12.5px] text-danger transition-colors hover:bg-danger/15'

export const fieldLabel = 'flex items-center justify-between text-[11px] tracking-[1px] text-muted'

export const textInput =
  'w-full rounded-lg border border-line bg-black/25 px-2.5 py-2 text-[13px] text-text-warm outline-none transition-colors focus:border-line-strong'

export const selectInput =
  'w-full cursor-pointer appearance-none rounded-lg border border-line bg-black/25 px-2.5 py-2 pr-7 text-[13px] text-text-warm outline-none transition-colors focus:border-line-strong'

export const rangeInput = 'h-[22px] w-full accent-gold'

export const colorInput =
  'h-8 w-full cursor-pointer rounded-lg border border-line bg-black/25 p-[3px] [color-scheme:dark]'

/** Thin parchment scrollbar for the scrollable inspector cards. */
export const scrollPane =
  '[scrollbar-width:thin] [scrollbar-color:rgba(206,170,106,0.25)_transparent] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded [&::-webkit-scrollbar-thumb]:bg-[rgba(206,170,106,0.25)] [&::-webkit-scrollbar-track]:bg-transparent'

export const hintBox =
  'rounded-lg border border-dashed border-gold/25 bg-black/[0.18] px-2.5 py-2 text-[11.5px] leading-relaxed text-muted'

export const metaLine = 'text-[11.5px] tracking-[0.5px] text-muted tabular-nums'

export const sectionTitle =
  'mt-2 text-xs font-semibold uppercase tracking-[2px] text-muted'

export const panelTitle =
  'flex items-center gap-2 font-lore text-base font-semibold tracking-[2px] text-gold-bright'

export const statusPill =
  'rounded-full border border-gold/40 bg-gold/15 px-2.5 py-0.5 text-[11px] text-gold-bright'
