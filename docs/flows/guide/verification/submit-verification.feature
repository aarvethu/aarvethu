@flow:GUIDE-VERIFY-SUBMIT @role:guide @ui-verified
Feature: Submit guide verification documents
  As a guide I want to upload my documents and submit them so that AARVETHU can verify my profile.

  Background:
    Given I am signed in as a guide and I open the "Verification" tab of the guide console

  Scenario: New guide starts verification
    Then I see "Verification status" and "Upload your documents to start verification."
    When I upload my identity and qualification documents such as "Aadhaar card", "Degree certificate" and "Experience proof"
    And I record my "Owner selfie" and an "Office photo" if I have an office
    And I choose "Submit for review"
    Then the page shows that my documents are with the AARVETHU review team

  Scenario: Location cannot be captured
    When my browser has no location
    Then I see "GPS is not available in this browser" or "Could not read your location"
    And I can choose "Tell us why manual review is needed"

  Scenario: Review rejects the documents
    Given the reviewer rejects my submission
    Then I see "Verification was rejected. Fix the reason below and resubmit." with the "Reviewer note:"
    When I fix the issue and choose "Submit for review"
    Then the submission is reviewed again

  Scenario: Guide is verified or suspended
    Then a verified guide sees "You are a verified AARVETHU Student Guide."
    And a suspended guide sees "This guide account is suspended."
    And if status cannot load I see "Could not load your verification status."
