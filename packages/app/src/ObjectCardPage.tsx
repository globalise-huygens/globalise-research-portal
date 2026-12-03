import '@globalise/design/styles.css';
import './ObjectCardPage.css';
import { useEffect } from 'react';
import { getRouteApi } from '@globalise/router';
import { Container, Grid, Spinner } from '@globalise/design';
import { handle } from '@globalise/common/uri';
import { loadObjectCard, ObjectCardView } from '@globalise/object-card';
import { useResolveObjectCardRoute } from './share/useResolveObjectCardRoute';

const route = getRouteApi(`/${handle}/$`);

export function ObjectCardPage() {
  const { uri } = route.useParams();
  const { focused } = route.useSearch();
  const isResolved = useResolveObjectCardRoute(uri);

  useEffect(() => {
    if (isResolved) {
      loadObjectCard(uri).catch(console.error);
    }
  }, [uri, isResolved]);

  return (
    <main className='object-card-page'>
      <Container>
        <Grid>
          <div className="slot-content-band">
            {isResolved ? <ObjectCardView focused={focused}/> : <Spinner label="Loading record"/>}
          </div>
        </Grid>
      </Container>
    </main>
  );
}
