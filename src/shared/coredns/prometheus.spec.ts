import { describe, expect, it } from 'vitest';
import { prometheusPorts } from './prometheus';

describe('Corefile Prometheus ports', () => {
  it('resolves default and explicit ports in server blocks and imported local snippets', () => {
    const source = `(endpoint) {
  prometheus "[::]:9253"
}
(common) {
  import endpoint
}
. {
  import common
}
example.org {
  prometheus
}
example.net {
  prometheus :9253
}`;
    expect(prometheusPorts(source)).toEqual([9253, 9153]);
  });

  it('ignores comments and unused snippets but does not assume external imports are empty', () => {
    const source = '(unused) {\n prometheus :9253\n}\n. {\n # prometheus\n errors\n}\n';
    expect(prometheusPorts(source)).toEqual([]);
    expect(prometheusPorts(`${source}\nimport /etc/coredns/*.server`)).toBeNull();
    expect(prometheusPorts('. {\n prometheus :{$METRICS_PORT}\n}')).toBeNull();
  });
});
