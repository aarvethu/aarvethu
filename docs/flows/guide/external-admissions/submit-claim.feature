@flow:GUIDE-EXTERNAL-SUBMIT @role:guide @ui-verified
Feature: Submit an external admission claim
  As a guide I want to submit an admission I helped with outside the platform so that it can be verified.

  Background:
    Given I am signed in as a guide and I open the "Student Connect" tab of the guide console

  Scenario: Guide submits a claim
    When I fill "Student mobile (10 digits)" and "College name"
    And I add the evidence rows
    And I choose "Submit for review (500 credits)"
    Then I see the evidence rows appear under the claim with their review status

  Scenario: Guide has not submitted anything
    Given I have not filed a claim
    Then I see "Nothing submitted"
    And I see "Your evidence rows appear here with review status."

  Scenario: Claim is incomplete
    When I choose "Submit for review (500 credits)" without a valid 10-digit mobile or college name
    Then the claim is not sent
    And I see what is missing

  Scenario: Claim is reviewed
    Then the claim shows whether it is accepted or rejected
    And the reason is shown when it is rejected
