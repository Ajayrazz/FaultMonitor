import { Router } from 'express';
import { generateOpenApiDocument } from '../validation/openapi';

const router = Router();

router.get('/', (req, res) => {
  const document = generateOpenApiDocument();
  res.json(document);
});

export default router;
