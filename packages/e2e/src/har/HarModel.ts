export type Har = {
  log: { entries: HarEntry[] };
};

export type HarEntry = {
  startedDateTime: string;
  request: HarRequest;
};

export type HarRequest = {
  method: string;
  url: string;
  headers: HarHeader[];
  postData?: { text: string };
};

export type HarHeader = {
  name: string;
  value: string;
};
