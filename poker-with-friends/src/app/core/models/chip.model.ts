export interface ChipOption {
  image: string;
  label: string;
  value: number;
}

export const CHIP_DENOMINATIONS: ChipOption[] = [
  { image: '/assets/imgs/chip-rojo.png', label: '$500', value: 500 },
  { image: '/assets/imgs/chip-verde.png', label: '$200', value: 200 },
  { image: '/assets/imgs/chip-amarillo.png', label: '$150', value: 150 },
  { image: '/assets/imgs/chip-morado.png', label: '$100', value: 100 },
  { image: '/assets/imgs/chip-celeste.png', label: '$50', value: 50 },
  { image: '/assets/imgs/chip-rosado.png', label: '$15', value: 15 },
  { image: '/assets/imgs/chip-celeste.png', label: '$10', value: 10 },
  { image: '/assets/imgs/chip-amarillo.png', label: '$5', value: 5 },
];

