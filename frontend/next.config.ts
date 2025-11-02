import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 支持 GitHub Pages 静态导出
  output: process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true' ? 'export' : undefined,
  
  // 动态 basePath（通过环境变量设置）
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  
  // GitHub Pages 需要 trailing slash
  trailingSlash: process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true' ? true : false,
  
  // 静态导出时禁用图片优化（GitHub Pages 不支持）
  images: process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true' ? {
    unoptimized: true,
  } : undefined,
  
  headers() {
    // Required by FHEVM 
    // 静态导出时 headers 不可用
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT === 'true') {
      return Promise.resolve([]);
    }
    
    return Promise.resolve([
      {
        source: '/:path*',
        headers: [
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'require-corp',
          },
        ],
      },
      {
        source: '/:path*.wasm',
        headers: [
          { key: 'Content-Type', value: 'application/wasm' },
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
        ],
      },
    ]);
  }
};

export default nextConfig;

