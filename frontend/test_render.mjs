import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
});

const validCode = `erDiagram
    USER ||--o{ TODO : "owns"
    TODO {
        int id PK
        string title
        boolean is_done
        datetime created_at
        int user_id FK
    }`;

mermaid.render('test-id', validCode)
  .then(res => console.log('RENDER SUCCESS, SVG length:', res.svg.length))
  .catch(err => console.error('RENDER FAILED:', err));
