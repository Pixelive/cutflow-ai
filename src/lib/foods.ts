import type { Food } from '../types'
// Ponto de partida. São médias de tabela; itens de marca vêm marcados para conferir no rótulo.
type Row = [id: string, name: string, portion: string, grams: number | null, kcal: number, p: number, c: number, f: number, note?: string, check?: 1]
const rows: Row[] = [
  ['banana', 'Banana', '1 média', 118, 105, 1.3, 27, 0.4],
  ['ovo', 'Ovo', '1 grande', 50, 72, 6.3, 0.4, 4.8],
  ['arroz', 'Arroz branco', '1 porção cozida', 150, 195, 4, 42, 0.4, 'peso cozido'],
  ['pao', 'Pão de forma', '1 fatia', 40, 100, 3.6, 18, 1.2, '', 1],
  ['wrap', 'Wrap proteico', '1 unidade', 45, 130, 12, 10, 4, '', 1],
  ['queijo-light', 'Queijo light', '1 fatia', 21, 55, 6, 0.3, 3.2, '', 1],
  ['cream-light', 'Cream cheese light', '1 colher', 30, 50, 2.4, 2, 3.6, '', 1],
  ['atum', 'Atum em spring water', '1 lata (95 g)', 70, 80, 18, 0, 0.6, 'drenado', 1],
  ['frango', 'Peito de frango desfiado', '100 g', 100, 165, 31, 0, 3.6, 'cozido, sem óleo'],
  ['bolar', 'Beef Bolar Blade Roast', '100 g', 100, 190, 30, 0, 7.5, 'cozido, sem a gordura aparente'],
  ['pork-sizzle', 'Pork Sizzle Steak', '100 g', 100, 150, 29, 0, 3.5, 'cozido, sem óleo'],
  ['moida', 'Carne moída 10%', '100 g', 100, 172, 20, 0, 10, 'peso cru'],
  ['whiting', 'Whiting fillets', '100 g', 100, 82, 18, 0, 0.9, 'peso cru, sem óleo'],
  ['iogurte', 'Woolworths High Protein Plain Yoghurt', '1 pote pequeno', 170, 105, 17, 7, 0.4, '', 1],
  ['whey', 'Whey protein chocolate', '1 scoop', 30, 118, 23, 2.5, 1.8, 'com água', 1],
  ['musashi', 'Musashi shake pronto', '1 garrafa', 375, 210, 30, 14, 3.5, '', 1],
  ['fropro', 'Sorvete proteico (FroPro)', '100 g', 100, 110, 8, 13, 3, '', 1],
  ['morango', 'Morangos / frutas vermelhas', '1 xícara', 150, 48, 1, 9, 0.4],
  ['leite', 'Leite desnatado', '1 copo', 250, 88, 9, 12.5, 0.3],
  ['cafe', 'Café preto', '1 xícara', 200, 2, 0.3, 0, 0],
  ['cappuccino', 'Cappuccino com leite desnatado', '1 médio', 250, 75, 7.5, 10, 0.3],
  ['zero', 'Refrigerante ou energético zero', '1 lata', 375, 5, 0, 0, 0],
]
export const starterFoods = (): Food[] => rows.map(([id, name, portion, grams, kcal, p, c, f, note, check]) =>
  ({ id, name, portion, grams, kcal, p, c, f, ...(note ? { note } : {}), ...(check ? { check: true } : {}) }))
