@flow:SUP-KYC-REJECT @role:support @ui-verified
Feature: Reject a KYC document
  As a support user I want to reject an unclear or wrong document so that the student can upload a correct one.

  Background:
    Given I am signed in as a support user and I open the "KYC Queue" tab of the support console

  Scenario: Support user rejects a document
    When I choose "Reject" on a document
    Then I give the reason
    And the document is marked as rejected and the student is asked to upload a new one

  Scenario: No reason is given
    When I try to reject without a reason
    Then the document is not rejected

  Scenario: Rejecting fails
    Given the decision cannot be saved
    Then I see the reason in a message
    And the document stays pending
