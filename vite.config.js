import { defineConfig } from 'vite'
export default defineConfig({
  base:'./',
  server:{host:'0.0.0.0'},
  build:{
    rollupOptions:{
      output:{
        manualChunks(id){
          if(id.includes('/three/build/three.core'))return 'geometry'
          if(id.includes('/three/'))return 'renderer'
        }
      }
    }
  }
})
