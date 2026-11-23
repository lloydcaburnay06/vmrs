import TravelRequestsPage from './TravelRequestsPage'
import type { AuthUser } from '../types'

function AllTravelsPage({ currentUser }: { currentUser: AuthUser }) {
  return <TravelRequestsPage currentUser={currentUser} mode="all" />
}

export default AllTravelsPage
