import type { CSSProperties, PropsWithChildren } from 'react';
import { Space, type SpaceProps } from 'antd';

interface PageContainerProps {
  style?: CSSProperties;
  size?: SpaceProps['size'];
}

const PageContainer = ({ children, style, size = 8 }: PropsWithChildren<PageContainerProps>) => (
  <Space
    orientation="vertical"
    size={size}
    style={{
      width: '100%',
      padding: '8px 12px',
      boxSizing: 'border-box',
      ...style
    }}
  >
    {children}
  </Space>
);

export default PageContainer;
