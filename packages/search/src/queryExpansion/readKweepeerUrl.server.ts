import { createServerFn } from '@tanstack/react-start';
import { readConfig } from '@globalise/common/config';

const readKweepeerUrl = createServerFn({ method: 'GET' })
  .handler(() => readConfig().kweepeerUrl);

export default readKweepeerUrl;
