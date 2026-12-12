import { defineConfig } from 'vite'

// Keep Three's stable code cacheable across changes to the city and portfolio.
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/three.core'))
            return 'geometry'
          if (id.includes('/node_modules/three/')) return 'renderer'
        },
      },
    },
  },
})
