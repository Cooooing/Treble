import { defineConfig, presetUno, transformerDirectives, transformerVariantGroup } from 'unocss';
import { presetUi } from '@vean/unocss';

export default defineConfig({
  presets: [presetUno(), presetUi()],
  transformers: [transformerDirectives(), transformerVariantGroup()]
});
