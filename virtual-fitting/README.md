# Virtual Fitting Module

This module is responsible for the virtual try-on experiment in the IPDA style platform.

## MVP flow

1. Receive a user image and a selected garment image from the backend.
2. Validate image type, size, and required inputs.
3. Run the selected virtual try-on model or inference pipeline.
4. Return the generated result image and processing status to the backend.

## Implementation notes

- Start with offline image upload and result display; real-time webcam operation is a later enhancement.
- Evaluate model availability, hardware requirements, image quality, and license before selecting an implementation.
- Keep model inference isolated from the web API so it can be replaced without changing the frontend contract.
- Do not commit user photos, generated results, model weights, secrets, or local environment files.

The model and API contract will be finalized after a feasibility test.
