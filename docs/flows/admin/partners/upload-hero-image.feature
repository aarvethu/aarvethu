@flow:ADM-HERO-UPLOAD @role:admin @ui-verified
Feature: Upload the landing hero image
  As a Super Admin I want to upload a hero image for the landing page so that visitors see the new hero.

  Background:
    Given I am signed in as a Super Admin and I open the "Landing Page" tab of the Admin console

  Scenario: Admin uploads a hero image
    When I choose "Upload image" or "Replace image"
    Then I see "Upload landing hero image" with "Hero preview"
    And I see "WEBP only · max 10MB · portrait 9:16 is fine." and "Any dimensions work — the hero crops to fit."
    And I see "Preview shows the exact 16:10 landing-tile crop."
    When I pick a WEBP image and choose "Upload hero"
    Then it shows "Uploading…" while it uploads, then "Queued", "Uploading" and "Ready"
    And I see "Hero image uploaded."

  Scenario: Wrong file type
    When I pick a file that is not a WEBP image
    Then I see "Use a WEBP image."

  Scenario: File is too large
    When I pick a file over 10MB
    Then I see "File must be 10MB or smaller."

  Scenario: Upload fails
    Given the upload fails
    Then I see "Upload failed." and can choose "Retry"
