@flow:SUP-KYC-VERIFY @role:support @ui-verified
Feature: Verify a KYC document
  As a support user I want to verify a student’s or guide’s document so that their identity is confirmed.

  Background:
    Given I am signed in as a support user and I open the "KYC Queue" tab of the support console

  Scenario: Support user verifies a document
    Then I see the submitted documents in the queue with "Submitted student and guide IDs appear here." when there are items
    When I choose "Verify" on a document
    Then the document is marked as verified

  Scenario: No documents waiting
    Then I see "No documents waiting"

  Scenario: Verifying fails
    Given the decision cannot be saved
    Then I see the reason in a message
    And the document stays pending
