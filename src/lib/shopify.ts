const STORE_DOMAIN = import.meta.env.VITE_SHOPIFY_STORE_DOMAIN;
const STOREFRONT_TOKEN = import.meta.env.VITE_SHOPIFY_STOREFRONT_TOKEN;
const API_VERSION = "2025-01";

if (!STORE_DOMAIN || !STOREFRONT_TOKEN) {
  throw new Error(
    "Missing VITE_SHOPIFY_STORE_DOMAIN or VITE_SHOPIFY_STOREFRONT_TOKEN env vars"
  );
}

const ENDPOINT = `https://${STORE_DOMAIN}/api/${API_VERSION}/graphql.json`;

async function shopifyFetch<T>(
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Storefront-Access-Token": STOREFRONT_TOKEN,
    },
    body: JSON.stringify({ query, variables }),
  });

  const { data, errors } = await res.json();

  if (errors?.length) {
    throw new Error(errors.map((e: { message: string }) => e.message).join(", "));
  }

  return data as T;
}

export type ShopifyMoney = {
  amount: string;
  currencyCode: string;
};

export type ShopifyProductVariant = {
  id: string;
  title: string;
  availableForSale: boolean;
  price: ShopifyMoney;
};

export type ShopifyImage = {
  url: string;
  altText: string | null;
};

export type ShopifyProduct = {
  id: string;
  handle: string;
  title: string;
  description: string;
  images: { nodes: ShopifyImage[] };
  variants: { nodes: ShopifyProductVariant[] };
};

const PRODUCT_QUERY = /* GraphQL */ `
  query Product($handle: String!) {
    product(handle: $handle) {
      id
      handle
      title
      description
      images(first: 10) {
        nodes {
          url
          altText
        }
      }
      variants(first: 10) {
        nodes {
          id
          title
          availableForSale
          price {
            amount
            currencyCode
          }
        }
      }
    }
  }
`;

export async function getProduct(
  handle: string
): Promise<ShopifyProduct | null> {
  const data = await shopifyFetch<{ product: ShopifyProduct | null }>(
    PRODUCT_QUERY,
    { handle }
  );
  return data.product;
}

export type ShopifyCartLine = {
  id: string;
  quantity: number;
  merchandise: {
    id: string;
    price: ShopifyMoney;
    product: {
      title: string;
      featuredImage: { url: string; altText: string | null } | null;
    };
  };
};

export type ShopifyCart = {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  cost: { totalAmount: ShopifyMoney };
  lines: { nodes: ShopifyCartLine[] };
};

const CART_FRAGMENT = /* GraphQL */ `
  fragment CartFields on Cart {
    id
    checkoutUrl
    totalQuantity
    cost {
      totalAmount {
        amount
        currencyCode
      }
    }
    lines(first: 50) {
      nodes {
        id
        quantity
        merchandise {
          ... on ProductVariant {
            id
            price {
              amount
              currencyCode
            }
            product {
              title
              featuredImage {
                url
                altText
              }
            }
          }
        }
      }
    }
  }
`;

const CART_CREATE_MUTATION = /* GraphQL */ `
  ${CART_FRAGMENT}
  mutation CartCreate($variantId: ID!, $quantity: Int!) {
    cartCreate(
      input: { lines: [{ merchandiseId: $variantId, quantity: $quantity }] }
    ) {
      cart {
        ...CartFields
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Result of a cart mutation. Shopify can return an updated cart *and* user
 * errors at the same time (e.g. a quantity it couldn't fully apply), so the
 * error message is returned alongside the cart instead of being thrown.
 */
export type CartMutationResult = {
  cart: ShopifyCart;
  errorMessage: string | null;
};

type CartMutationPayload = {
  cart: ShopifyCart | null;
  userErrors: { message: string }[];
};

function toCartResult(payload: CartMutationPayload): CartMutationResult {
  const errorMessage = payload.userErrors.length
    ? payload.userErrors.map((e) => e.message).join(", ")
    : null;
  if (!payload.cart) {
    throw new Error(errorMessage ?? "Shopify did not return a cart");
  }
  return { cart: payload.cart, errorMessage };
}

export async function createCart(
  variantId: string,
  quantity = 1
): Promise<CartMutationResult> {
  const data = await shopifyFetch<{ cartCreate: CartMutationPayload }>(
    CART_CREATE_MUTATION,
    { variantId, quantity }
  );
  return toCartResult(data.cartCreate);
}

const CART_LINES_ADD_MUTATION = /* GraphQL */ `
  ${CART_FRAGMENT}
  mutation CartLinesAdd($cartId: ID!, $variantId: ID!, $quantity: Int!) {
    cartLinesAdd(
      cartId: $cartId
      lines: [{ merchandiseId: $variantId, quantity: $quantity }]
    ) {
      cart {
        ...CartFields
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export async function addToCart(
  cartId: string,
  variantId: string,
  quantity = 1
): Promise<CartMutationResult> {
  const data = await shopifyFetch<{ cartLinesAdd: CartMutationPayload }>(
    CART_LINES_ADD_MUTATION,
    { cartId, variantId, quantity }
  );
  return toCartResult(data.cartLinesAdd);
}

const CART_LINES_UPDATE_MUTATION = /* GraphQL */ `
  ${CART_FRAGMENT}
  mutation CartLinesUpdate($cartId: ID!, $lineId: ID!, $quantity: Int!) {
    cartLinesUpdate(
      cartId: $cartId
      lines: [{ id: $lineId, quantity: $quantity }]
    ) {
      cart {
        ...CartFields
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export async function updateCartLine(
  cartId: string,
  lineId: string,
  quantity: number
): Promise<CartMutationResult> {
  const data = await shopifyFetch<{ cartLinesUpdate: CartMutationPayload }>(
    CART_LINES_UPDATE_MUTATION,
    { cartId, lineId, quantity }
  );
  return toCartResult(data.cartLinesUpdate);
}

const CART_LINES_REMOVE_MUTATION = /* GraphQL */ `
  ${CART_FRAGMENT}
  mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
    cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
      cart {
        ...CartFields
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export async function removeCartLine(
  cartId: string,
  lineId: string
): Promise<CartMutationResult> {
  const data = await shopifyFetch<{ cartLinesRemove: CartMutationPayload }>(
    CART_LINES_REMOVE_MUTATION,
    { cartId, lineIds: [lineId] }
  );
  return toCartResult(data.cartLinesRemove);
}

const CART_BUYER_IDENTITY_UPDATE_MUTATION = /* GraphQL */ `
  ${CART_FRAGMENT}
  mutation CartBuyerIdentityUpdate(
    $cartId: ID!
    $buyerIdentity: CartBuyerIdentityInput!
  ) {
    cartBuyerIdentityUpdate(cartId: $cartId, buyerIdentity: $buyerIdentity) {
      cart {
        ...CartFields
      }
      userErrors {
        field
        message
      }
    }
  }
`;

/**
 * Attaches a signed-in customer to the cart so checkout pre-fills their
 * details. Takes the Customer Account API access token; Shopify's checkout
 * docs say to call this again whenever that token is refreshed.
 */
export async function updateCartBuyerIdentity(
  cartId: string,
  customerAccessToken: string
): Promise<CartMutationResult> {
  const data = await shopifyFetch<{
    cartBuyerIdentityUpdate: CartMutationPayload;
  }>(CART_BUYER_IDENTITY_UPDATE_MUTATION, {
    cartId,
    buyerIdentity: { customerAccessToken },
  });
  return toCartResult(data.cartBuyerIdentityUpdate);
}

const CART_QUERY = /* GraphQL */ `
  ${CART_FRAGMENT}
  query Cart($cartId: ID!) {
    cart(id: $cartId) {
      ...CartFields
    }
  }
`;

export async function getCart(cartId: string): Promise<ShopifyCart | null> {
  const data = await shopifyFetch<{ cart: ShopifyCart | null }>(CART_QUERY, {
    cartId,
  });
  return data.cart;
}
