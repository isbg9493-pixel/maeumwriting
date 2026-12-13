/* 원본은 Tailwind CDN(브라우저에서 즉석 생성)이라 'hover:' + 변수처럼 조립한 클래스도 동작했다.
   미리 만드는 방식에서는 조립한 클래스가 빠지므로 색 클래스를 넉넉히 safelist에 넣는다. */
module.exports = {
  content: ['./src/**/*.{js,jsx}'],
  safelist: [
    { pattern: /^(bg|text|border|ring)-(pink|teal|sky|red|yellow|blue|green|indigo|purple|orange|gray|amber|emerald)-(50|100|200|300|400|500|600|700|800|900)$/, variants: ['hover', 'focus'] }
  ],
  theme: { extend: {} },
  plugins: []
};
