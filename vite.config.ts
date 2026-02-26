import { defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import { execSync } from 'child_process'
import { resolve } from 'path'

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background.ts'),
        content: resolve(__dirname, 'src/content.ts'),
        options: resolve(__dirname, 'src/options.ts'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name].js',
        assetFileNames: '[name].[ext]',
      },
    },
  },
  plugins: [
    viteStaticCopy({
      targets: [
        { src: 'manifest.json', dest: '.' },
        { src: 'src/styles.css', dest: '.' },
        { src: 'src/options.html', dest: '.' },
      ],
    }),
    {
      name: 'package-xpi',
      apply: 'build',
      closeBundle: () => {
        if (process.env.PACKAGE_XPI !== 'true') return
        const distPath = resolve(__dirname, 'dist')
        const xpiPath = resolve(distPath, 'open-tab-highlighter.xpi')
        execSync(`powershell Compress-Archive -Path "${distPath}\\*" -DestinationPath "${xpiPath}" -Force`)
        console.log('\nPackaged: dist/open-tab-highlighter.xpi')
      },
    },
  ],
})
