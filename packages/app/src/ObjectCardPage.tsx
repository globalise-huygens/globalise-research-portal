import '@globalise/design/styles.css';
import { useEffect } from 'react';
import { getRouteApi } from '@globalise/router';
import { Container, Grid, PageLoading } from '@globalise/design';
import { handle } from '@globalise/common/uri';
import { loadingRecordLabel, loadObjectCard, ObjectCardView } from '@globalise/object-card';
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
            {isResolved
              ? <ObjectCardView uri={uri} focused={focused}/>
              : <PageLoading label={loadingRecordLabel}/>}
          </div>
        </Grid>
      </Container>
    </main>
  );
}
