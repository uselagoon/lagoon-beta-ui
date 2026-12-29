import { gql } from '@apollo/client';

export default gql`
  mutation rotateProjectPrivateKey($id: Int!) {
    rotateProjectPrivateKey(input: { project: { id: $id } }) {
      id
      name
      publicKey
    }
  }
`;
