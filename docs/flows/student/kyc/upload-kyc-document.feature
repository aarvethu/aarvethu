@flow:STU-KYC-UPLOAD @role:student @ui-verified
Feature: Upload a KYC document
  As a student I want to upload and track my identity and academic documents so that my admission can be completed.

  Background:
    Given I am signed in as a student and I open "Profile → KYC Documents"

  Scenario: Student uploads a document
    Then I see "KYC Documents" and "Identity and academic documents"
    When I choose "Document type" and pick a type such as "Aadhaar card", "Passport", "10th marksheet", "12th marksheet", "PAN card", "Voter ID", "Driving licence" or "Other government ID"
    And I choose "Choose a file" and pick a PDF, JPG, PNG or WEBP under 10MB
    And I choose "Upload document"
    Then I see "Uploading..." with progress
    And I see "KYC document uploaded."
    And the document shows as "Pending verification"

  Scenario: Student picks a wrong file or file too large
    When I choose a file of another type
    Then I see "Use a PDF, JPG, PNG or WEBP file."
    And when the file is over 10MB I see "File must be 10MB or smaller."

  Scenario: Student has not chosen a file
    When I choose "Upload document" without a file
    Then I see "Choose a document to upload."

  Scenario: Upload fails
    Given the upload cannot complete
    Then I see "Upload failed. Please try again."
    And I can choose "Choose a different file" and retry

  Scenario: Student has no document yet or reviews past uploads
    Given I have not uploaded anything
    Then I see "No document uploaded yet."
    And I see "Previous uploads (kept for audit)" with "View" for older files
