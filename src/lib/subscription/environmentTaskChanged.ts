import { gql } from '@apollo/client';

export const taskChangedFragment = gql`
  fragment TaskChangedFields on Task {
    id
    name
    taskName
    status
    created
    started
    completed
    service
    adminOnlyView
  }
`;

export default gql`
  subscription subscribeToTasks($environment: Int!) {
    taskChanged(environment: $environment) {
      ...TaskChangedFields
    }
  }
  ${taskChangedFragment}
`;
