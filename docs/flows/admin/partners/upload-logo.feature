@flow:ADM-PARTNER-LOGO @role:admin @ui-verified
Feature: Upload a partner logo
  As a Super Admin I want to upload a partner's logo so that the landing page shows it instead of a placeholder.

  Background:
    Given I am signed in as a Super Admin and I open the "Landing Page" tab of the Admin console

  Scenario: Admin uploads a logo
    Given a partner shows "Placeholder"
    When I choose "Replace logo"
    Then I see the logo upload dialog with a "Logo preview"
    When I pick a WEBP logo and choose "Upload logo"
    Then it shows "Uploading…" while it uploads, then "Queued" and "Uploading" progress
    And I see "Partner logo uploaded."
    And the partner shows "Logo" with its size

  Scenario: Wrong file type
    When I pick a file that is not a WEBP image
    Then I see "Use a WEBP image."

  Scenario: File is too large
    When I pick a file over 5MB
    Then I see "File must be 5MB or smaller."

  Scenario: Upload fails
    Given the upload fails
    Then I see "Upload failed." and can choose "Retry"
