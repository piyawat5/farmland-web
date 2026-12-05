import type { ArticleSource } from './types'

// แหล่งอ้างอิงที่ใช้ซ้ำหลายบทความ (ตรวจลิงก์แล้ว 2026-12-05)
export const SRC = {
  fao: { label: 'FAO: Mud crab aquaculture, a practical manual (2011)', url: 'https://www.fao.org/4/ba0110e/ba0110e.pdf' },
  romano: { label: 'Romano & Zeng 2007: ความเป็นพิษของแอมโมเนียต่อลูกปูทะเล', url: 'https://sciencedirect.com/science/article/pii/S1095643307009956' },
  nitrite: { label: 'Seneriches-Abiera และคณะ 2007: ความเป็นพิษของไนไตรท์ต่อลูกปูทะเล', url: 'https://repository.seafdec.org.ph/handle/10862/2071' },
  azra: { label: 'Azra & Ikhwanuddin 2015: รีวิวอาหารแม่พันธุ์ปูทะเล', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4778523/' },
  boyd: { label: 'Boyd: pH แกว่งในบ่อเลี้ยงสัตว์น้ำ กับอัลคาไลน์', url: 'https://www.globalseafood.org/advocate/the-inevitable-ph-fluctuations-of-aquaculture-pond-water/' },
  ppuf: {
    label: 'งานวิจัยแบคทีเรียในน้ำเลี้ยงปูแนวตั้งที่ใช้ตัวกรองจุลินทรีย์ (P-PUF)',
    url: 'https://www.researchgate.net/publication/399837198_Bacterial_Diversity_and_Abundance_in_the_Rearing_Water_of_Vertical_Crab_Farming_Applied_with_Microbial-based_Portable_Urban_Filter_P-PUF',
  },
  temp29: { label: 'อุณหภูมิที่เหมาะกับปูทะเล S. serrata ในระบบน้ำหมุนเวียน (29 °C ดีที่สุด)', url: 'https://journal.ipb.ac.id/jurnalikt/article/view/22727' },
  tempPara: { label: 'อุณหภูมิ 20-35 °C กับลูกปู S. paramamosain', url: 'https://www.scielo.br/j/nau/a/BkfRzZ8jmy7xfNqbYjP3w8K/' },
  jbl: { label: 'JBL: การเรียงวัสดุกรองจากหยาบไปละเอียด', url: 'https://www.jbl.de/en/products/detail/9764/jbl-cermec' },
  bacillus: { label: 'Le และคณะ 2025: โปรไบโอติกที่มีบาซิลลัสในการอนุบาลลูกปูทะเล', url: 'https://jad.hcmuaf.edu.vn/index.php/jad/article/view/1189' },
} satisfies Record<string, ArticleSource>
