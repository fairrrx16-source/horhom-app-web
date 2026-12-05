import React from 'react';
import { MenuColorTheme } from '../types';

export const HORHOM_LOGO_SRC =
  '/assets/aistudio/5DA93B89-8982-4253-B134-C15821E881A0_72e7661c.png';

export const HorhomLogo: React.FC<{ className?: string }> = ({
  className = 'w-full h-auto',
}) => (
  <img
    src={HORHOM_LOGO_SRC}
    alt="Horhom หอหอม"
    referrerPolicy="no-referrer"
    className={`object-contain select-none ${className}`}
  />
);

export const HorhomAppIcon: React.FC<{
  sizeClass?: string;
  roundedClass?: string;
}> = ({ sizeClass = 'w-10 h-10', roundedClass = 'rounded-xl' }) => (
  <div
    className={`${sizeClass} ${roundedClass} bg-[#FAF3E3] ring-2 ring-[#F0D4B0]/85 shadow-md overflow-hidden shrink-0 flex items-center justify-center`}
  >
    <img
      src={HORHOM_LOGO_SRC}
      alt="Horhom หอหอม"
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover scale-[1.06] select-none"
    />
  </div>
);

export const MENU_COLOR_THEMES: Record<
  MenuColorTheme,
  {
    label: string;
    cardBg: string;
    cardBorder: string;
    swatch: string;
    accentText: string;
    softBtn: string;
  }
> = {
  peach: {
    label: 'พีชอบอุ่น',
    cardBg: 'bg-[#FCF0EA]',
    cardBorder: 'border-[#F0D1C2]',
    swatch: 'bg-[#E88B67]',
    accentText: 'text-[#A34220]',
    softBtn: 'bg-[#FCE6DC] hover:bg-[#F8D8C9] text-[#8B3517]',
  },
  mint: {
    label: 'เขียวใบหอม',
    cardBg: 'bg-[#EDF6EE]',
    cardBorder: 'border-[#C5E0C9]',
    swatch: 'bg-[#4F8A5B]',
    accentText: 'text-[#25623D]',
    softBtn: 'bg-[#E1F1E3] hover:bg-[#D0E9D4] text-[#225837]',
  },
  butter: {
    label: 'ครีมเนยอุ่น',
    cardBg: 'bg-[#FFF7E2]',
    cardBorder: 'border-[#EEDBA8]',
    swatch: 'bg-[#E6B245]',
    accentText: 'text-[#8C5B0A]',
    softBtn: 'bg-[#FBEEC8] hover:bg-[#F7E3AC] text-[#734A07]',
  },
  sky: {
    label: 'ฟ้าพาสเทล',
    cardBg: 'bg-[#EEF6FB]',
    cardBorder: 'border-[#C6DFF0]',
    swatch: 'bg-[#5E9ED6]',
    accentText: 'text-[#1F5C8E]',
    softBtn: 'bg-[#DEEEF9] hover:bg-[#CCE4F6] text-[#194A73]',
  },
  taro: {
    label: 'ม่วงลาเวนเดอร์',
    cardBg: 'bg-[#F5F0FC]',
    cardBorder: 'border-[#DDD0F3]',
    swatch: 'bg-[#9476D8]',
    accentText: 'text-[#553A94]',
    softBtn: 'bg-[#EAE0FA] hover:bg-[#DDD0F7] text-[#452D7B]',
  },
};

export function getMenuTheme(theme?: MenuColorTheme) {
  return MENU_COLOR_THEMES[theme || 'mint'] || MENU_COLOR_THEMES.mint;
}
