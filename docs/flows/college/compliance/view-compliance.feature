@flow:COLL-COMPLIANCE-VIEW @role:college @ui-verified
Feature: View compliance status
  As a college partner I want to see my compliance evidence and review state so that I can keep my college in good standing.

  Background:
    Given I am signed in as a college partner and I open the "Compliance" tab of the college console

  Scenario: College sees its compliance
    Then I see "Compliance centre" with the stages "Pending", "Submitted", "Verified" and "Rejected"
    And I see my evidence rows with their reference and status

  Scenario: College updates an evidence reference
    When I edit "Evidence reference" and choose "Save"
    Then my reference is saved and shown in the row

  Scenario: Compliance cannot load
    Given the compliance data cannot be loaded
    Then I see a short failure message
    And no evidence rows are shown
